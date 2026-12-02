import { useEffect, useRef } from "react"
import { cssTimeToMs } from "@/lib/css-time"

/**
 * Fades an element in when `key` changes, and never on first paint. It is a
 * one-shot Web Animation rather than a CSS entrance, because @starting-style and
 * @keyframes both replay whenever the element is shown again: a resize across a
 * breakpoint, or a full-page capture that briefly re-lays out the page. A
 * capture taken at the start of that replay painted the caption at a fifth of
 * its contrast. The resting style is fully opaque, so legibility never waits on
 * the fade.
 */
export function useSwapIn<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null)
  const last = useRef(key)
  useEffect(() => {
    if (last.current === key) return
    last.current = key
    const tokens = getComputedStyle(document.documentElement)
    const duration = cssTimeToMs(tokens.getPropertyValue("--dur-swap"))
    const easing = tokens.getPropertyValue("--curve-swap").trim()
    if (duration && easing) ref.current?.animate({ opacity: [0, 1] }, { duration, easing })
  }, [key])
  return ref
}
