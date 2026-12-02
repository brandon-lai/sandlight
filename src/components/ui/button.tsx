import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/*
 * Owned after the de-generic pass: named transitions with scale, a 0.96 press
 * gated on motion-safe and on every disabled form, solid hover steps instead of
 * translucent /80 fills, 44px targets, an instant focus ring.
 */
const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent",
    "text-sm font-medium whitespace-nowrap select-none [-webkit-tap-highlight-color:transparent]",
    "transition-[background-color,color,box-shadow,scale] duration-150 ease-out",
    "motion-safe:not-disabled:not-data-disabled:not-aria-[haspopup]:active:scale-[0.96]",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    "disabled:pointer-events-none data-disabled:pointer-events-none",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ].join(" "),
  {
    variants: {
      variant: {
        /* sits inside the toolbar: no fill until hovered */
        quiet: "text-muted-foreground hover:bg-accent hover:text-foreground data-disabled:text-disabled-foreground",
        /* the one filled action on a page, used by the not-found page */
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
      },
      size: {
        default: "h-11 min-w-11 px-3.5 has-[>svg:first-child]:ps-3 pointer-coarse:h-12",
      },
    },
    defaultVariants: { variant: "quiet", size: "default" },
  }
)

function Button({
  className,
  variant = "quiet",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }
