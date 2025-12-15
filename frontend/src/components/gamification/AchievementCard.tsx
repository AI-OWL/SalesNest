"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Lock, Check } from "lucide-react"

interface AchievementCardProps {
  title: string
  description: string
  icon: React.ReactNode
  unlocked?: boolean
  progress?: number
  maxProgress?: number
  rarity?: "common" | "rare" | "epic" | "legendary"
  className?: string
}

const rarityConfig = {
  common: {
    border: "border-border",
    glow: "",
    label: "Common",
    labelClass: "text-muted-foreground",
  },
  rare: {
    border: "border-accent",
    glow: "",
    label: "Rare",
    labelClass: "text-accent",
  },
  epic: {
    border: "border-secondary",
    glow: "shadow-glow",
    label: "Epic",
    labelClass: "text-secondary",
  },
  legendary: {
    border: "border-warning",
    glow: "shadow-glow-warning",
    label: "Legendary",
    labelClass: "text-warning",
  },
}

export function AchievementCard({
  title,
  description,
  icon,
  unlocked = false,
  progress,
  maxProgress,
  rarity = "common",
  className,
}: AchievementCardProps) {
  const config = rarityConfig[rarity]
  const hasProgress = progress !== undefined && maxProgress !== undefined
  const progressPercent = hasProgress ? (progress / maxProgress) * 100 : 0

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border-2 bg-card p-4 transition-all duration-300",
        unlocked ? config.border : "border-border",
        unlocked && config.glow,
        !unlocked && "opacity-75",
        className
      )}
    >
      {/* Rarity indicator */}
      <div className="absolute top-2 right-2">
        <span className={cn("text-[10px] font-bold uppercase tracking-wider", config.labelClass)}>
          {config.label}
        </span>
      </div>

      <div className="flex items-start gap-4">
        {/* Icon */}
        <div
          className={cn(
            "relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl",
            unlocked ? "bg-gradient-primary text-white" : "bg-muted text-muted-foreground"
          )}
        >
          {unlocked ? (
            icon
          ) : (
            <Lock className="h-6 w-6" />
          )}
          {unlocked && (
            <div className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-success text-white">
              <Check className="h-3 w-3" />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <h4 className={cn("font-bold truncate", unlocked ? "text-foreground" : "text-muted-foreground")}>
            {title}
          </h4>
          <p className="text-sm text-muted-foreground line-clamp-2 mt-0.5">
            {description}
          </p>

          {/* Progress bar */}
          {hasProgress && !unlocked && (
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-muted-foreground">Progress</span>
                <span className="text-xs font-semibold text-foreground">
                  {progress} / {maxProgress}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-primary transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
