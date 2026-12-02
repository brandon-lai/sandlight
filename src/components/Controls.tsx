import { Pause, Play, RotateCcw } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup } from "@/components/ui/toggle-group"
import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from "@/components/ui/toolbar"
import { SHAPES, SHAPE_ORDER, type ShapeId } from "@/engine/shapes"

interface Props {
  shape: ShapeId
  onShape(shape: ShapeId): void
  /** False when nothing can pour: no WebGL, or reduced motion. */
  playback: boolean
  onPourAgain(): void
  paused: boolean
  canPause: boolean
  onPause(): void
}

const icon = "col-start-1 row-start-1 transition-[opacity,scale,filter] duration-300 ease-swap"
const iconOff = "opacity-0 motion-safe:scale-25 motion-safe:blur-[4px]"

export function Controls({ shape, onShape, playback, onPourAgain, paused, canPause, onPause }: Props) {
  return (
    <Toolbar aria-label="Pour" className="max-sm:grid max-sm:w-full max-sm:max-w-md max-sm:grid-cols-2">
      <ToggleGroup
        aria-label="Shape"
        value={[shape]}
        onValueChange={(value) => {
          const next = value[0] as ShapeId | undefined
          if (next && next !== shape) onShape(next)
        }}
        className="max-sm:col-span-2 max-sm:grid max-sm:grid-cols-[repeat(4,minmax(max-content,1fr))]"
      >
        {SHAPE_ORDER.map((id) => (
          <ToolbarButton key={id} render={<Toggle value={id} />} className="max-sm:px-1">
            {SHAPES[id].label}
          </ToolbarButton>
        ))}
      </ToggleGroup>
      {playback && (
        <>
          <ToolbarSeparator className="max-sm:hidden" />
          <ToolbarGroup aria-label="Playback" className="max-sm:col-span-2 max-sm:grid max-sm:grid-cols-2">
            <ToolbarButton render={<Button />} onClick={onPourAgain}>
              <RotateCcw strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
              Pour again
            </ToolbarButton>
            <ToolbarButton render={<Button />} onClick={onPause} disabled={!canPause}>
              <span className="grid size-4 place-items-center" aria-hidden="true">
                <Pause strokeWidth={1.75} absoluteStrokeWidth className={cn(icon, paused && iconOff)} />
                <Play strokeWidth={1.75} absoluteStrokeWidth className={cn(icon, !paused && iconOff)} />
              </span>
              <span className="grid text-start">
                <span className={cn("col-start-1 row-start-1", paused && "invisible")}>Pause</span>
                <span className={cn("col-start-1 row-start-1", !paused && "invisible")}>Resume</span>
              </span>
            </ToolbarButton>
          </ToolbarGroup>
        </>
      )}
    </Toolbar>
  )
}
