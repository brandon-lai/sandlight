import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { cn } from "cn"
import { layoutFor } from "@/engine/build"
import { Engine, type Phase } from "@/engine/engine"
import { TUNE } from "@/engine/renderer"
import { SHAPE_ORDER, type ShapeId } from "@/engine/shapes"

/** Space between the ground line and the controls under it. */
const FLOOR_GAP = 28
/** The layout the stills were rendered at (tools/still.html), in CSS px. */
export const STILL = { width: 1200, height: 1000, floor: 900 }

interface Props {
  shape: ShapeId
  nonce: number
  paused: boolean
  reduced: boolean
  failed: boolean
  /** The element the ground line sits above. */
  groundRef: RefObject<HTMLElement | null>
  onPhase(phase: Phase, shape: ShapeId): void
  onFail(): void
}

interface Frame {
  width: number
  height: number
  floor: number
}

const deviceDpr = () => Math.min(window.devicePixelRatio || 1, 2)

/** Where a still goes so its ground line and scale match the live pour. */
function stillBox(shape: ShapeId, f: Frame) {
  const k = layoutFor(shape, { ...f, grains: 0 }).H / layoutFor(shape, { ...STILL, grains: 0 }).H
  const width = STILL.width * k
  return { width, height: STILL.height * k, left: f.width / 2 - width / 2, top: f.floor - STILL.floor * k }
}

export function Stage({ shape, nonce, paused, reduced, failed, groundRef, onPhase, onFail }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const lastPour = useRef<{ shape: ShapeId; nonce: number } | null>(null)
  const handlers = useRef({ onPhase, onFail })
  const [frame, setFrame] = useState<Frame>({ width: 0, height: 0, floor: 0 })
  const [shown, setShown] = useState(false)

  useLayoutEffect(() => {
    handlers.current = { onPhase, onFail }
  })

  // measure synchronously first, then follow resizes
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const measure = () => {
      const box = canvas.getBoundingClientRect()
      const groundTop = groundRef.current ? groundRef.current.getBoundingClientRect().top - box.top : box.height
      const width = Math.round(box.width)
      const height = Math.round(box.height)
      const floor = Math.round(Math.min(height - 8, Math.max(height * 0.45, groundTop - FLOOR_GAP)))
      setFrame((f) => (f.width === width && f.height === height && f.floor === floor ? f : { width, height, floor }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(canvas)
    if (groundRef.current) ro.observe(groundRef.current)
    window.addEventListener("resize", measure)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [groundRef])

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let engine: Engine
    try {
      engine = new Engine(canvas, {
        reduced,
        onPhase: (p, s) => handlers.current.onPhase(p, s),
        onFirstFrame: () => setShown(true),
        onFail: () => handlers.current.onFail(),
      })
    } catch {
      handlers.current.onFail()
      return
    }
    engineRef.current = engine
    lastPour.current = null
    const probe = window as unknown as { __sandlight?: object }
    probe.__sandlight = {
      stats: () => engine.stats(),
      ...(import.meta.env.DEV ? { seek: (t: number) => engine.seek(t), step: (dt: number) => engine.step(dt), bench: (n?: number) => engine.bench(n), tune: TUNE, engine } : {}),
    }
    return () => {
      engine.dispose()
      engineRef.current = null
      delete probe.__sandlight
    }
    // reduced motion is passed on below; the engine is made once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (frame.width) engineRef.current?.setLayout(frame.width, frame.height, frame.floor, deviceDpr())
  }, [frame])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine || !frame.width) return
    const last = lastPour.current
    if (last && last.shape === shape && last.nonce === nonce) return
    lastPour.current = { shape, nonce }
    engine.pour(shape)
  }, [shape, nonce, frame.width])

  useEffect(() => {
    engineRef.current?.setPaused(paused)
  }, [paused])

  useEffect(() => {
    engineRef.current?.setReduced(reduced)
  }, [reduced])

  return (
    <div className="absolute inset-0" aria-hidden="true">
      <canvas ref={canvasRef} className={cn("reveal absolute inset-0 block size-full", shown && !failed ? "opacity-100" : "opacity-0")} />
      {failed && frame.width > 0 &&
        SHAPE_ORDER.map((id) => {
          const b = stillBox(id, frame)
          return (
            <img
              key={id}
              src={`/stills/${id}.webp`}
              alt=""
              width={STILL.width}
              height={STILL.height}
              decoding="async"
              className={cn("reveal absolute max-w-none [mask-image:linear-gradient(to_bottom,transparent,black_20%)]", id === shape ? "opacity-100" : "opacity-0")}
              style={{ left: b.left, top: b.top, width: b.width, height: b.height }}
            />
          )
        })}
    </div>
  )
}
