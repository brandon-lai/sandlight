import { useSyncExternalStore } from "react"

const QUERY = "(prefers-reduced-motion: reduce)"

function subscribe(onChange: () => void) {
  const m = matchMedia(QUERY)
  m.addEventListener("change", onChange)
  return () => m.removeEventListener("change", onChange)
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => matchMedia(QUERY).matches)
}
