import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-soft shadow-primary-cta hover:bg-primary-hover hover:shadow-glow hover:opacity-90 hover:-translate-y-0.5 active:translate-y-0 active:shadow-soft",
        destructive:
          "bg-destructive text-destructive-foreground shadow-soft hover:bg-destructive/90 hover:shadow-md [&_svg]:text-destructive-foreground",
        outline:
          "border-2 border-border bg-background text-foreground hover:border-primary hover:bg-surface-alt hover:text-primary",
        secondary:
          "bg-secondary text-secondary-foreground shadow-soft hover:bg-secondary-hover hover:-translate-y-0.5",
        ghost:
          "text-foreground hover:bg-surface-alt hover:text-primary",
        link:
          "text-primary underline-offset-4 hover:underline",
        // New gamified variants
        success:
          "bg-success text-success-foreground shadow-soft hover:shadow-glow-success hover:-translate-y-0.5",
        warning:
          "bg-warning text-warning-foreground shadow-soft hover:shadow-glow-warning hover:-translate-y-0.5",
        gradient:
          "bg-gradient-primary text-white shadow-soft hover:shadow-glow hover:-translate-y-0.5 active:translate-y-0",
        "gradient-success":
          "bg-gradient-success text-white shadow-soft hover:shadow-glow-success hover:-translate-y-0.5",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-12 rounded-xl px-8 text-base",
        xl: "h-14 rounded-xl px-10 text-lg",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8",
        "icon-lg": "h-12 w-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
