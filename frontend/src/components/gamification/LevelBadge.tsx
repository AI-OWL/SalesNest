"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Trophy, Star, Crown, Gem, Medal } from "lucide-react"

type LevelTier = "bronze" | "silver" | "gold" | "platinum" | "diamond"

interface LevelBadgeProps {
  level: number
  size?: "sm" | "md" | "lg"
  showIcon?: boolean
  showLabel?: boolean
  className?: string
}

function getLevelTier(level: number): LevelTier {
  if (level <= 10) return "bronze"
  if (level <= 25) return "silver"
  if (level <= 50) return "gold"
  if (level <= 75) return "platinum"
  return "diamond"
}

const tierConfig: Record<
  LevelTier,
  {
    icon: React.ElementType
    classes: string
    label: string
  }
> = {
  bronze: {
    icon: Medal,
    classes: "bg-level-bronze text-white",
    label: "Bronze",
  },
  silver: {
    icon: Star,
    classes: "bg-level-silver text-foreground",
    label: "Silver",
  },
  gold: {
    icon: Trophy,
    classes: "bg-gradient-gold text-foreground shadow-glow-warning",
    label: "Gold",
  },
  platinum: {
    icon: Crown,
    classes: "bg-level-platinum text-foreground",
    label: "Platinum",
  },
  diamond: {
    icon: Gem,
    classes: "bg-gradient-diamond text-cyan-900 shadow-glow",
    label: "Diamond",
  },
}

export function LevelBadge({
  level,
  size = "md",
  showIcon = true,
  showLabel = false,
  className,
}: LevelBadgeProps) {
  const tier = getLevelTier(level)
  const config = tierConfig[tier]
  const Icon = config.icon

  const sizeClasses = {
    sm: "px-2 py-0.5 text-xs gap-1",
    md: "px-3 py-1 text-sm gap-1.5",
    lg: "px-4 py-1.5 text-base gap-2",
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
        config.classes,
        sizeClasses[size],
        className
      )}
    >
      {showIcon && <Icon className={iconSizes[size]} />}
      <span>Lv. {level}</span>
      {showLabel && <span className="opacity-75">({config.label})</span>}
    </div>
  )
}

export { getLevelTier, type LevelTier }
