import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-200",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow-sm hover:shadow-glow",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary-hover",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground shadow-sm",
        outline:
          "border-border-strong text-foreground bg-background",
        success:
          "border-transparent bg-success text-success-foreground shadow-sm",
        warning:
          "border-transparent bg-warning text-warning-foreground shadow-sm",
        accent:
          "border-transparent bg-accent text-accent-foreground shadow-sm",
        // Gamification badges
        xp:
          "border-transparent bg-gradient-primary text-white shadow-sm",
        streak:
          "border-transparent bg-gradient-warm text-white shadow-glow-mastery",
        bronze:
          "border-transparent bg-level-bronze text-white",
        silver:
          "border-transparent bg-level-silver text-foreground",
        gold:
          "border-transparent bg-gradient-gold text-foreground shadow-glow-warning",
        platinum:
          "border-transparent bg-level-platinum text-foreground",
        diamond:
          "border-transparent bg-gradient-diamond text-cyan-900 shadow-glow",
      },
      size: {
        default: "px-3 py-1 text-xs",
        sm: "px-2 py-0.5 text-[10px]",
        lg: "px-4 py-1.5 text-sm",
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, size, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant, size }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
