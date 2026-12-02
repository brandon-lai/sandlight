import { Toggle as TogglePrimitive } from "@base-ui/react/toggle"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/*
 * Owned after the de-generic pass: named transitions (scale included, so the
 * press eases), a 0.96 press that never fires when disabled or under reduced
 * motion, solid hover and selected fills, 44px targets, an instant focus ring.
 */
const toggleVariants = cva(
  [
    "group/toggle inline-flex items-center justify-center gap-1.5 rounded-md border border-transparent",
    "text-sm font-medium whitespace-nowrap text-muted-foreground select-none [-webkit-tap-highlight-color:transparent]",
    "transition-[background-color,color,box-shadow,scale] duration-150 ease-out",
    "hover:bg-accent hover:text-foreground",
    "data-pressed:bg-selected data-pressed:text-selected-foreground data-pressed:shadow-border",
    "data-pressed:hover:bg-selected-hover data-pressed:hover:text-selected-foreground",
    "motion-safe:not-disabled:not-data-disabled:active:scale-[0.96]",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    "disabled:pointer-events-none data-disabled:text-disabled-foreground",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ].join(" "),
  {
    variants: {
      size: {
        default: "h-11 min-w-11 px-3.5 pointer-coarse:h-12",
      },
    },
    defaultVariants: { size: "default" },
  }
)

function Toggle({ className, size = "default", ...props }: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  return <TogglePrimitive data-slot="toggle" className={cn(toggleVariants({ size, className }))} {...props} />
}

export { Toggle, toggleVariants }
