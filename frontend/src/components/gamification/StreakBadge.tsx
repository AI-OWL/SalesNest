"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Flame } from "lucide-react"

interface StreakBadgeProps {
  days: number
  size?: "sm" | "md" | "lg"
  showLabel?: boolean
  animated?: boolean
  className?: string
}

export function StreakBadge({
  days,
  size = "md",
  showLabel = true,
  animated = true,
  className,
}: StreakBadgeProps) {
  const isActive = days > 0

  const sizeClasses = {
    sm: "px-2 py-1 text-xs gap-1",
    md: "px-3 py-1.5 text-sm gap-1.5",
    lg: "px-4 py-2 text-base gap-2",
  }

  const iconSizes = {
    sm: "w-3 h-3",
    md: "w-4 h-4",
    lg: "w-5 h-5",
  }

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full font-bold transition-all duration-200",
        isActive
          ? "bg-gradient-warm text-white shadow-glow-mastery"
          : "bg-muted text-muted-foreground",
        sizeClasses[size],
        className
      )}
    >
      <Flame
        className={cn(
          iconSizes[size],
          isActive && animated && "animate-streak-flame"
        )}
      />
      <span>{days}</span>
      {showLabel && <span className="opacity-90">day{days !== 1 ? "s" : ""}</span>}
    </div>
  )
}
