import { EMITTER_STRIDE, STRIDE, type Pour } from "./build"
import { COMPOSITE_FS, DOWN_FS, FULL_VS, GRAIN_FS, GRAIN_VS, HAZE_FS, LIGHT_FS, LIGHT_VS, PREFILTER_FS, UP_FS } from "./shaders"

type Uniforms = Record<string, WebGLUniformLocation | null>
interface Program {
  prog: WebGLProgram
  u: Uniforms
}
interface Target {
  tex: WebGLTexture
  fbo: WebGLFramebuffer
  w: number
  h: number
}

export interface GpuPour {
  pour: Pour
  vao: WebGLVertexArrayObject
  lightVao: WebGLVertexArrayObject | null
  buffers: WebGLBuffer[]
}

export interface SetState {
  gpu: GpuPour
  /** Seconds since this pour began. */
  time: number
  /** Set time at which the floor opens, or a large number. */
  drain: number
  /** World px to screen px, when the window has changed since the build. */
  scale: number
  alpha: number
}

export interface FrameState {
  width: number
  height: number
  floor: number
  dpr: number
  /** Source height above the ground, tan of the inner and outer cone, intensity. */
  spot: [number, number, number, number]
  drift: number
  haze: number
}

const NIGHT_0 = [0.0027, 0.0025, 0.0021]
const BLOOM_LEVELS = 5

/** The look, in one place. Mutable so the dev tools can tune it live. */
export const TUNE = {
  spotPower: 1.0,
  spotColor: [1.0, 0.87, 0.71] as [number, number, number],
  ambient: [0.012, 0.013, 0.016] as [number, number, number],
  haze: 0.05,
  lightPower: 1.0,
  threshold: 0.9,
  bloom: 0.16,
  exposure: 1.0,
  shutter: 1 / 100,
}

export class Renderer {
  readonly gl: WebGL2RenderingContext
  private grain: Program
  private haze: Program
  private light: Program
  private prefilter: Program
  private down: Program
  private up: Program
  private composite: Program
  private programs: Program[]
  private parallel: { COMPLETION_STATUS_KHR: number } | null
  private ready = false
  private hdrFormat: { internal: number; type: number }
  private scene: Target | null = null
  private hazeTarget: Target | null = null
  private lightTarget: Target | null = null
  private bloom: Target[] = []
  private emptyVao: WebGLVertexArrayObject
  private size = { w: 0, h: 0, cssW: 0, cssH: 0 }

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    })
    if (!gl) throw new Error("WebGL2 unavailable")
    this.gl = gl
    this.parallel = gl.getExtension("KHR_parallel_shader_compile")
    const float = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")
    this.hdrFormat = float ? { internal: gl.RGBA16F, type: gl.HALF_FLOAT } : { internal: gl.RGBA8, type: gl.UNSIGNED_BYTE }

    this.grain = this.program(GRAIN_VS, GRAIN_FS)
    this.haze = this.program(FULL_VS, HAZE_FS)
    this.light = this.program(LIGHT_VS, LIGHT_FS)
    this.prefilter = this.program(FULL_VS, PREFILTER_FS)
    this.down = this.program(FULL_VS, DOWN_FS)
    this.up = this.program(FULL_VS, UP_FS)
    this.composite = this.program(FULL_VS, COMPOSITE_FS)
    this.programs = [this.grain, this.haze, this.light, this.prefilter, this.down, this.up, this.composite]
    this.emptyVao = gl.createVertexArray()!
  }

  isReadyCached() {
    return this.ready
  }

  /** True once every program has compiled and linked. Never blocks when the driver compiles in parallel. */
  isReady() {
    if (this.ready) return true
    const gl = this.gl
    if (this.parallel) {
      const done = this.programs.every((p) => gl.getProgramParameter(p.prog, this.parallel!.COMPLETION_STATUS_KHR))
      if (!done) return false
    }
    for (const p of this.programs) {
      if (!gl.getProgramParameter(p.prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p.prog) || "link failed")
      p.u = this.uniforms(p.prog)
    }
    this.ready = true
    return true
  }

  private program(vs: string, fs: string): Program {
    const gl = this.gl
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      return sh
    }
    const v = compile(gl.VERTEX_SHADER, vs)
    const f = compile(gl.FRAGMENT_SHADER, fs)
    const prog = gl.createProgram()!
    gl.attachShader(prog, v)
    gl.attachShader(prog, f)
    gl.linkProgram(prog)
    if (!this.parallel && !gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`${gl.getShaderInfoLog(v) || ""}\n${gl.getShaderInfoLog(f) || ""}\n${gl.getProgramInfoLog(prog) || ""}`)
    }
    return { prog, u: {} }
  }

  private uniforms(prog: WebGLProgram): Uniforms {
    const gl = this.gl
    const out: Uniforms = {}
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i)
      if (info) out[info.name] = gl.getUniformLocation(prog, info.name)
    }
    return out
  }

  private target(w: number, h: number): Target {
    const gl = this.gl
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, this.hdrFormat.internal, w, h, 0, gl.RGBA, this.hdrFormat.type, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return { tex, fbo, w, h }
  }

  private freeTarget(t: Target | null) {
    if (!t) return
    this.gl.deleteTexture(t.tex)
    this.gl.deleteFramebuffer(t.fbo)
  }

  resize(cssW: number, cssH: number, dpr: number) {
    const gl = this.gl
    const w = Math.max(1, Math.round(cssW * dpr))
    const h = Math.max(1, Math.round(cssH * dpr))
    const canvas = gl.canvas as HTMLCanvasElement
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    if (this.size.w === w && this.size.h === h && this.size.cssW === cssW && this.size.cssH === cssH) return
    this.size = { w, h, cssW, cssH }
    this.freeTarget(this.scene)
    this.freeTarget(this.hazeTarget)
    this.freeTarget(this.lightTarget)
    this.bloom.forEach((b) => this.freeTarget(b))
    this.scene = this.target(w, h)
    this.hazeTarget = this.target(Math.max(1, Math.round(cssW / 2)), Math.max(1, Math.round(cssH / 2)))
    this.lightTarget = this.target(Math.max(1, Math.round(cssW / 4)), Math.max(1, Math.round(cssH / 4)))
    this.bloom = []
    let bw = w
    let bh = h
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      bw = Math.max(1, Math.round(bw / 2))
      bh = Math.max(1, Math.round(bh / 2))
      this.bloom.push(this.target(bw, bh))
    }
  }

  upload(pour: Pour): GpuPour {
    const gl = this.gl
    const vao = gl.createVertexArray()!
    gl.bindVertexArray(vao)
    const vbo = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, pour.data, gl.STATIC_DRAW)
    for (let a = 0; a < 6; a++) {
      gl.enableVertexAttribArray(a)
      gl.vertexAttribPointer(a, 4, gl.FLOAT, false, STRIDE * 4, a * 16)
      gl.vertexAttribDivisor(a, 1)
    }
    const buffers = [vbo]
    let lightVao: WebGLVertexArrayObject | null = null
    if (pour.emitterCount > 0) {
      lightVao = gl.createVertexArray()!
      gl.bindVertexArray(lightVao)
      const ebo = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, ebo)
      gl.bufferData(gl.ARRAY_BUFFER, pour.emitters, gl.STATIC_DRAW)
      for (let a = 0; a < 3; a++) {
        gl.enableVertexAttribArray(a)
        gl.vertexAttribPointer(a, 4, gl.FLOAT, false, EMITTER_STRIDE * 4, a * 16)
        gl.vertexAttribDivisor(a, 1)
      }
      buffers.push(ebo)
    }
    gl.bindVertexArray(null)
    return { pour, vao, lightVao, buffers }
  }

  release(g: GpuPour) {
    const gl = this.gl
    gl.deleteVertexArray(g.vao)
    if (g.lightVao) gl.deleteVertexArray(g.lightVao)
    g.buffers.forEach((b) => gl.deleteBuffer(b))
  }

  private fullscreen() {
    this.gl.bindVertexArray(this.emptyVao)
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3)
  }

  private bindTarget(t: Target | null) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null)
    gl.viewport(0, 0, t ? t.w : this.size.w, t ? t.h : this.size.h)
  }

  draw(sets: SetState[], f: FrameState) {
    if (!this.isReady() || !this.scene || !this.lightTarget || !this.hazeTarget) return false
    const gl = this.gl
    const view = [f.width, f.height, f.floor, f.dpr] as const
    const [sr, sg, sb] = TUNE.spotColor

    // 1. the light the lamps cast on nearby sand, at quarter resolution
    this.bindTarget(this.lightTarget)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    let u = this.light.u
    gl.useProgram(this.light.prog)
    gl.uniform4f(u.uView, ...view)
    gl.uniform1f(u.uPower, TUNE.lightPower)
    for (const s of sets) {
      if (!s.gpu.lightVao || s.alpha <= 0.001) continue
      gl.uniform1f(u.uTime, s.time)
      gl.uniform1f(u.uDrain, s.drain)
      gl.uniform1f(u.uScale, s.scale)
      gl.bindVertexArray(s.gpu.lightVao)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.gpu.pour.emitterCount)
    }
    gl.disable(gl.BLEND)

    // 2. haze in the beam, at half resolution; it is soft, so nothing is lost
    this.bindTarget(this.hazeTarget)
    u = this.haze.u
    gl.useProgram(this.haze.prog)
    gl.uniform4f(u.uView, ...view)
    gl.uniform4f(u.uSpot, ...f.spot)
    gl.uniform3f(u.uSpotColor, sr, sg, sb)
    gl.uniform1f(u.uDrift, f.drift)
    gl.uniform1f(u.uHaze, f.haze)
    this.fullscreen()

    // 3. the grains
    this.bindTarget(this.scene)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    u = this.grain.u
    gl.useProgram(this.grain.prog)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.lightTarget.tex)
    gl.uniform1i(u.uLight, 0)
    gl.uniform4f(u.uView, ...view)
    gl.uniform4f(u.uSpot, ...f.spot)
    gl.uniform3f(u.uSpotColor, sr, sg, sb)
    gl.uniform3f(u.uAmbient, ...TUNE.ambient)
    gl.uniform1f(u.uShutter, TUNE.shutter)
    for (const s of sets) {
      if (s.alpha <= 0.001) continue
      const p = s.gpu.pour.params
      gl.uniform1f(u.uTime, s.time)
      gl.uniform1f(u.uDrain, s.drain)
      gl.uniform1f(u.uScale, s.scale)
      gl.uniform1f(u.uAlpha, s.alpha)
      gl.uniform4f(u.uPhys, p.g, p.y0, p.vy0, p.k)
      gl.uniform4f(u.uGrain, p.s, p.radius, p.H, p.hw)
      gl.bindVertexArray(s.gpu.vao)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.gpu.pour.count)
    }
    gl.disable(gl.BLEND)

    // 4. bloom: bright pass, then down the chain and back up
    this.bindTarget(this.bloom[0])
    u = this.prefilter.u
    gl.useProgram(this.prefilter.prog)
    gl.bindTexture(gl.TEXTURE_2D, this.scene.tex)
    gl.uniform1i(u.uSrc, 0)
    gl.uniform2f(u.uTexel, 1 / this.scene.w, 1 / this.scene.h)
    gl.uniform1f(u.uThreshold, TUNE.threshold)
    this.fullscreen()
    u = this.down.u
    gl.useProgram(this.down.prog)
    gl.uniform1i(u.uSrc, 0)
    for (let i = 1; i < this.bloom.length; i++) {
      const src = this.bloom[i - 1]
      this.bindTarget(this.bloom[i])
      gl.bindTexture(gl.TEXTURE_2D, src.tex)
      gl.uniform2f(u.uTexel, 1 / src.w, 1 / src.h)
      this.fullscreen()
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    u = this.up.u
    gl.useProgram(this.up.prog)
    gl.uniform1i(u.uSrc, 0)
    for (let i = this.bloom.length - 1; i > 0; i--) {
      const src = this.bloom[i]
      this.bindTarget(this.bloom[i - 1])
      gl.bindTexture(gl.TEXTURE_2D, src.tex)
      gl.uniform2f(u.uTexel, 1 / src.w, 1 / src.h)
      this.fullscreen()
    }
    gl.disable(gl.BLEND)

    // 5. haze and bloom over the grains, tonemapped onto the night
    this.bindTarget(null)
    u = this.composite.u
    gl.useProgram(this.composite.prog)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.scene.tex)
    gl.uniform1i(u.uScene, 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.bloom[0].tex)
    gl.uniform1i(u.uBloom, 1)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.hazeTarget.tex)
    gl.uniform1i(u.uHazeTex, 2)
    gl.uniform1f(u.uBloomK, TUNE.bloom)
    gl.uniform1f(u.uExposure, TUNE.exposure)
    gl.uniform1f(u.uRange, 1)
    gl.uniform3f(u.uBg, NIGHT_0[0], NIGHT_0[1], NIGHT_0[2])
    this.fullscreen()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindVertexArray(null)
    return true
  }

  dispose() {
    const gl = this.gl
    this.freeTarget(this.scene)
    this.freeTarget(this.hazeTarget)
    this.freeTarget(this.lightTarget)
    this.bloom.forEach((b) => this.freeTarget(b))
    this.programs.forEach((p) => gl.deleteProgram(p.prog))
    gl.deleteVertexArray(this.emptyVao)
  }
}
