import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group"
import { cn } from "cn"

function ToggleGroup({ className, ...props }: ToggleGroupPrimitive.Props) {
  return (
    <ToggleGroupPrimitive
      data-slot="toggle-group"
      className={cn("flex flex-row items-center gap-1 data-[orientation=vertical]:flex-col", className)}
      {...props}
    />
  )
}

export { ToggleGroup }
