"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Sparkles } from "lucide-react"

interface XPBarProps {
  currentXP: number
  maxXP: number
  level: number
  showLabel?: boolean
  size?: "sm" | "md" | "lg"
  className?: string
  animated?: boolean
}

export function XPBar({
  currentXP,
  maxXP,
  level,
  showLabel = true,
  size = "md",
  className,
  animated = true,
}: XPBarProps) {
  const percentage = Math.min((currentXP / maxXP) * 100, 100)

  const sizeClasses = {
    sm: "h-2",
    md: "h-3",
    lg: "h-4",
  }

  return (
    <div className={cn("w-full", className)}>
      {showLabel && (
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">Level {level}</span>
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            {currentXP.toLocaleString()} / {maxXP.toLocaleString()} XP
          </span>
        </div>
      )}
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-muted",
          sizeClasses[size]
        )}
      >
        <div
          className={cn(
            "h-full rounded-full bg-gradient-primary transition-all duration-700 ease-out",
            animated && "animate-xp-fill"
          )}
          style={{
            width: `${percentage}%`,
            "--xp-progress": `${percentage}%`,
          } as React.CSSProperties}
        />
        {/* Shine effect */}
        <div
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
          style={{
            transform: "skewX(-20deg)",
            animation: animated ? "shine 2s ease-in-out infinite" : "none",
          }}
        />
      </div>
    </div>
  )
}
