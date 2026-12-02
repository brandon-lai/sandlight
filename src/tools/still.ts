// Dev only (tools/still.html): hold one pour at a moment and draw it, for the stills and the share image.
import "@/index.css"
import { Engine } from "@/engine/engine"
import type { ShapeId } from "@/engine/shapes"

const q = new URLSearchParams(location.search)
const shape = (q.get("shape") ?? "tree") as ShapeId
const width = Number(q.get("w") ?? 1200)
const height = Number(q.get("h") ?? 1000)
const floor = Number(q.get("floor") ?? 900)
const dpr = Number(q.get("dpr") ?? 1)
const t = Number(q.get("t") ?? 30)
const left = Number(q.get("x") ?? 0)

document.getElementById("og")!.hidden = q.get("og") !== "1"
const canvas = document.getElementById("stage") as HTMLCanvasElement
Object.assign(canvas.style, { position: "fixed", left: `${left}px`, top: "0", width: `${width}px`, height: `${height}px` })

const state = { ready: false }
Object.assign(window, { __still: state })

const engine = new Engine(canvas, { reduced: false })
engine.setLayout(width, height, floor, dpr)
engine.pour(shape)
const wait = () => {
  if (engine.stats().sets > 0) {
    engine.seek(t)
    requestAnimationFrame(() => (state.ready = true))
  } else setTimeout(wait, 50)
}
wait()
