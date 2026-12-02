/// <reference lib="webworker" />
import { buildPour, type Frame } from "./build"
import type { ShapeId } from "./shapes"

export interface BuildRequest {
  id: number
  shape: ShapeId
  frame: Frame
  seed: number
}

self.onmessage = (e: MessageEvent<BuildRequest>) => {
  const { id, shape, frame, seed } = e.data
  const pour = buildPour(shape, frame, seed)
  ;(self as unknown as Worker).postMessage({ id, pour }, [pour.data.buffer, pour.emitters.buffer])
}
