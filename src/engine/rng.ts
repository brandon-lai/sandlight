/** Small seeded PRNG (mulberry32), so a pour is the same every time it is built. */
export function rng(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    range: (lo: number, hi: number) => lo + (hi - lo) * next(),
    /** Roughly normal, mean 0, sd 1 (sum of uniforms). */
    gauss: () => next() + next() + next() + next() - 2,
  }
}

export type Rng = ReturnType<typeof rng>

/** Stable 0..1 hash of two numbers, for texture that must not depend on draw order. */
export function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return s - Math.floor(s)
}
