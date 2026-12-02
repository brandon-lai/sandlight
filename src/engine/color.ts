export type RGB = [number, number, number]

/** OKLCH to linear sRGB, clamped at zero. The shader works in linear light. */
export function oklch(l: number, c: number, hDeg: number): RGB {
  const h = (hDeg * Math.PI) / 180
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b
  const s_ = l - 0.0894841775 * a - 1.291485548 * b
  const L = l_ ** 3
  const M = m_ ** 3
  const S = s_ ** 3
  return [
    Math.max(0, 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    Math.max(0, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    Math.max(0, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  ]
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

export function scale(a: RGB, k: number): RGB {
  return [a[0] * k, a[1] * k, a[2] * k]
}
