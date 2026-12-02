/**
 * Converts a CSS <time> token to the milliseconds element.animate() takes. The
 * unit has to be read, not assumed: the source says "300ms" but the minified
 * build ships ".3s". Anything that is not one non-negative time (empty,
 * unitless, var(), calc()) gives null, so the caller can skip the animation.
 */
export function cssTimeToMs(value: string): number | null {
  const match = /^\+?(\d*\.?\d+(?:e[+-]?\d+)?)(ms|s)$/i.exec(value.trim())
  if (!match) return null
  const ms = Number(match[1]) * (match[2].toLowerCase() === "s" ? 1000 : 1)
  return Number.isFinite(ms) ? ms : null
}
