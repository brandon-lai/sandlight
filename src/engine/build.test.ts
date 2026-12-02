import { describe, expect, it } from "vitest"
import { buildPour, sampleAt, STRIDE, type Frame } from "./build"
import { SHAPES, SHAPE_ORDER } from "./shapes"

const FRAMES: Record<string, Frame> = {
  desktop: { width: 1440, floor: 790, grains: 80000 },
  phone: { width: 390, floor: 640, grains: 36000 },
}

describe.each(Object.entries(FRAMES))("pour on %s", (_, frame) => {
  describe.each(SHAPE_ORDER)("%s", (shape) => {
    const pour = buildPour(shape, frame, 1)
    const { H, s } = pour.params
    const step = Math.max(1, Math.floor(pour.count / 2500))

    it("fills nearly every cell of the mould", () => {
      expect(pour.count).toBeGreaterThan(frame.grains * 0.3)
      expect(pour.dropped / (pour.count + pour.dropped)).toBeLessThan(0.02)
    })

    it("has no NaN or infinite values", () => {
      expect(pour.data.findIndex((v) => !Number.isFinite(v))).toBe(-1)
      expect(pour.emitters.findIndex((v) => !Number.isFinite(v))).toBe(-1)
    })

    it("rests in order and keeps every path continuous", () => {
      const eps = 1e-4
      for (let i = 0; i < pour.count; i += step) {
        const o = i * STRIDE
        if (i > 0) expect(pour.data[o + 14]).toBeGreaterThanOrEqual(pour.data[o + 14 - STRIDE])
        expect(pour.data[o]).toBeGreaterThan(-1e-4)
        for (const tb of [pour.data[o + 3], pour.data[o + 8], pour.data[o + 11], pour.data[o + 14]]) {
          const a = sampleAt(pour, i, tb - eps)
          const b = sampleAt(pour, i, tb + eps)
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.6)
        }
      }
    })

    it("comes to rest exactly on its target and never goes below the ground", () => {
      for (let i = 0; i < pour.count; i += step) {
        const o = i * STRIDE
        const end = sampleAt(pour, i, pour.data[o + 14] + 0.01)
        expect(end.phase).toBe(4)
        expect(end.x).toBeCloseTo(pour.data[o + 12], 4)
        expect(end.y).toBeCloseTo(pour.data[o + 13], 4)
        for (let t = pour.data[o + 3]; t < pour.data[o + 14]; t += 0.02) expect(sampleAt(pour, i, t).y).toBeGreaterThan(-0.01)
      }
    })

    it("slides inside the mould", () => {
      const near = (x: number, y: number) => {
        for (const [dx, dy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) if (SHAPES[shape].inside((x + dx) / H, (y + dy) / H)) return true
        return false
      }
      let outside = 0
      let total = 0
      for (let i = 0; i < pour.count; i += step) {
        const o = i * STRIDE
        const t2 = pour.data[o + 11]
        const tA = pour.data[o + 14]
        for (let q = 0.1; q < 1; q += 0.2) {
          const p = sampleAt(pour, i, t2 + (tA - t2) * q)
          total++
          if (!near(p.x, p.y)) outside++
        }
      }
      expect(outside / total).toBeLessThan(0.01)
    })

    it("rests each grain after the grain that holds it up", () => {
      const rowH = 0.866 * s
      const buckets = new Map<string, number[]>()
      const keyOf = (x: number, y: number) => `${Math.round(x / s)},${Math.round(y / rowH)}`
      for (let i = 0; i < pour.count; i++) {
        const o = i * STRIDE
        const kk = keyOf(pour.data[o + 12], pour.data[o + 13])
        const list = buckets.get(kk)
        if (list) list.push(i)
        else buckets.set(kk, [i])
      }
      let checked = 0
      let early = 0
      for (let i = 0; i < pour.count; i += step) {
        const o = i * STRIDE
        const x = pour.data[o + 12]
        const y = pour.data[o + 13]
        if (y < rowH * 1.5) continue
        for (const dxs of [-1, 0, 1]) {
          const list = buckets.get(keyOf(x + dxs * s * 0.5, y - rowH))
          if (!list) continue
          for (const j of list) {
            const oj = j * STRIDE
            if (Math.abs(pour.data[oj + 12] - x) > 0.75 * s || pour.data[oj + 13] >= y) continue
            checked++
            if (pour.data[o + 14] < pour.data[oj + 14] - 0.05) early++
          }
        }
      }
      expect(checked).toBeGreaterThan(0)
      expect(early / checked).toBeLessThan(0.01)
    })

    it("lights each emitter after its grains are at rest", () => {
      for (let i = 0; i < pour.count; i++) {
        const o = i * STRIDE
        const tOn = pour.data[o + 23]
        if (tOn >= 0) expect(tOn).toBeGreaterThan(pour.data[o + 14])
      }
      expect(pour.dimAt).toBeGreaterThanOrEqual(pour.settled)
    })
  })
})
