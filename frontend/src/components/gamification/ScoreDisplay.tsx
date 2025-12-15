"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { TrendingUp, TrendingDown, Minus } from "lucide-react"

interface ScoreDisplayProps {
  score: number
  maxScore?: number
  label?: string
  size?: "sm" | "md" | "lg" | "xl"
  trend?: "up" | "down" | "neutral"
  trendValue?: number
  showPercentage?: boolean
  animated?: boolean
  className?: string
}

export function ScoreDisplay({
  score,
  maxScore = 100,
  label,
  size = "md",
  trend,
  trendValue,
  showPercentage = false,
  animated = true,
  className,
}: ScoreDisplayProps) {
  const percentage = Math.round((score / maxScore) * 100)
  const [displayScore, setDisplayScore] = React.useState(animated ? 0 : score)

  React.useEffect(() => {
    if (!animated) {
      setDisplayScore(score)
      return
    }

    const duration = 1000
    const steps = 60
    const increment = score / steps
    let current = 0
    let step = 0

    const timer = setInterval(() => {
      step++
      current = Math.min(Math.round(increment * step), score)
      setDisplayScore(current)

      if (step >= steps) {
        clearInterval(timer)
        setDisplayScore(score)
      }
    }, duration / steps)

    return () => clearInterval(timer)
  }, [score, animated])

  const sizeClasses = {
    sm: "text-2xl",
    md: "text-3xl",
    lg: "text-4xl",
    xl: "text-5xl",
  }

  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus

  return (
    <div className={cn("inline-flex flex-col items-center gap-1", className)}>
      {label && (
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
      )}
      <div className="flex items-baseline gap-2">
        <span
          className={cn(
            "font-bold text-gradient-primary tabular-nums",
            sizeClasses[size]
          )}
        >
          {displayScore}
        </span>
        {showPercentage && (
          <span className="text-lg font-semibold text-muted-foreground">
            / {maxScore}
          </span>
        )}
      </div>
      {trend && trendValue !== undefined && (
        <div
          className={cn(
            "flex items-center gap-1 text-xs font-semibold",
            trend === "up" && "text-success",
            trend === "down" && "text-destructive",
            trend === "neutral" && "text-muted-foreground"
          )}
        >
          <TrendIcon className="w-3 h-3" />
          <span>
            {trend === "up" ? "+" : trend === "down" ? "-" : ""}
            {Math.abs(trendValue)}%
          </span>
        </div>
      )}
    </div>
  )
}
