import { useRef, useState } from "react"
import { Controls } from "@/components/Controls"
import { Stage } from "@/components/Stage"
import type { Phase } from "@/engine/engine"
import { SHAPES, type ShapeId } from "@/engine/shapes"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import { useSwapIn } from "@/hooks/use-swap-in"

const NO_WEBGL = "This browser can’t draw the pour, so you’re seeing the settled shape."

export default function App() {
  const reduced = useReducedMotion()
  const [shape, setShape] = useState<ShapeId>("tree")
  const [nonce, setNonce] = useState(0)
  const [paused, setPaused] = useState(false)
  const [phase, setPhase] = useState<{ phase: Phase; shape: ShapeId } | null>(null)
  const [failed, setFailed] = useState(false)
  const groundRef = useRef<HTMLDivElement>(null)
  const captionRef = useSwapIn<HTMLParagraphElement>(shape)
  const phoneCaptionRef = useSwapIn<HTMLParagraphElement>(shape)

  const current = SHAPES[shape]
  const settled = phase?.shape === shape && phase.phase === "settled"
  const status = failed ? "" : paused ? "Paused." : settled ? `The ${current.noun} has settled.` : `Pouring the ${current.noun}.`
  const playback = !failed && !reduced

  const choose = (next: ShapeId) => {
    setPaused(false)
    setShape(next)
  }
  const pourAgain = () => {
    setPaused(false)
    setNonce((n) => n + 1)
  }

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-hidden bg-background">
      <header className="absolute top-0 left-0 z-10 flex flex-col items-start gap-2 ps-[max(1.25rem,env(safe-area-inset-left))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:ps-8 sm:pt-8">
        <h1 className="wordmark">Sandlight</h1>
        <p ref={captionRef} className="caption max-w-[26ch] max-md:hidden xl:max-w-[34ch]">
          {current.caption}
        </p>
        {failed && <p className="caption max-w-[26ch] max-md:hidden xl:max-w-[34ch]">{NO_WEBGL}</p>}
      </header>

      <main className="flex grow flex-col">
        <Stage
          shape={shape}
          nonce={nonce}
          paused={paused}
          reduced={reduced}
          failed={failed}
          groundRef={groundRef}
          onPhase={(p, s) => setPhase({ phase: p, shape: s })}
          onFail={() => setFailed(true)}
        />
        {/* The shape’s least room: 128px up to the floor, plus the 28px floor gap.
            A screen too short for this and the controls scrolls instead of drawing the shape under them. */}
        <div className="min-h-39 grow" />
        <div
          ref={groundRef}
          className="relative z-10 flex flex-col items-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-8"
        >
          <p ref={phoneCaptionRef} className="caption text-center md:hidden">
            {current.caption}
          </p>
          {failed && <p className="caption text-center md:hidden">{NO_WEBGL}</p>}
          <Controls
            shape={shape}
            onShape={choose}
            playback={playback}
            onPourAgain={pourAgain}
            paused={paused}
            canPause={paused || !settled}
            onPause={() => setPaused((p) => !p)}
          />
        </div>
        <p role="status" className="sr-only">
          {status}
        </p>
      </main>
    </div>
  )
}
