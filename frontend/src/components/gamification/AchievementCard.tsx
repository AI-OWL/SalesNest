"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Lock, Check, Crown, Gem, Star, Award } from "lucide-react"
import { motion } from "framer-motion"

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
    border: "border-border/50",
    glow: "",
    label: "Common",
    labelClass: "text-muted-foreground",
    bgGradient: "from-muted/20 to-muted/10",
    iconBg: "bg-muted/30",
  },
  rare: {
    border: "border-accent/50",
    glow: "shadow-glow-accent",
    label: "Rare",
    labelClass: "text-accent",
    bgGradient: "from-accent/20 to-accent/10",
    iconBg: "bg-accent/30",
  },
  epic: {
    border: "border-secondary/50",
    glow: "shadow-glow-secondary",
    label: "Epic",
    labelClass: "text-secondary",
    bgGradient: "from-secondary/20 to-secondary/10",
    iconBg: "bg-secondary/30",
  },
  legendary: {
    border: "border-mastery/50",
    glow: "shadow-glow-mastery",
    label: "Legendary",
    labelClass: "text-mastery",
    bgGradient: "from-mastery/20 to-mastery/10",
    iconBg: "bg-mastery/30",
  },
}

function getRarityIcon(rarity: string) {
  switch (rarity) {
    case 'legendary':
      return <Crown className="w-4 h-4" />;
    case 'epic':
      return <Gem className="w-4 h-4" />;
    case 'rare':
      return <Star className="w-4 h-4" />;
    default:
      return <Award className="w-4 h-4" />;
  }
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
  const hasProgress = progress !== undefined && maxProgress !== undefined && maxProgress > 0
  const progressPercent = hasProgress ? Math.min(100, (progress / maxProgress) * 100) : 0

  return (
    <motion.div
      whileHover={{ scale: unlocked ? 1.02 : 1 }}
      transition={{ duration: 0.2 }}
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-card/50 backdrop-blur-sm p-5 transition-all duration-300",
        unlocked ? `${config.border} ${config.glow}` : "border-border/30",
        !unlocked && "opacity-70",
        className
      )}
    >
      {/* Background gradient for unlocked achievements */}
      {unlocked && (
        <div className={cn("absolute inset-0 bg-gradient-to-br opacity-50", config.bgGradient)} />
      )}
      
      {/* Rarity badge */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5">
        <span className={cn("text-[10px] font-bold uppercase tracking-wider flex items-center gap-1", config.labelClass)}>
          {getRarityIcon(rarity)}
          {config.label}
        </span>
      </div>

      <div className="relative flex items-start gap-4">
        {/* Icon */}
        <motion.div
          whileHover={{ rotate: unlocked ? 5 : 0 }}
          className={cn(
            "relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl transition-all",
            unlocked 
              ? "bg-gradient-primary text-white shadow-glow" 
              : "bg-muted/50 text-muted-foreground border border-border/50"
          )}
        >
          {unlocked ? (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 15 }}
            >
              {icon}
            </motion.div>
          ) : (
            <Lock className="h-7 w-7" />
          )}
          {unlocked && (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: "spring" }}
              className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-success shadow-lg"
            >
              <Check className="h-3.5 w-3.5 text-white" />
            </motion.div>
          )}
        </motion.div>

        {/* Content */}
        <div className="flex-1 min-w-0 pt-1">
          <h4 className={cn(
            "font-bold text-lg mb-1.5",
            unlocked ? "text-foreground" : "text-muted-foreground"
          )}>
            {title}
          </h4>
          <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">
            {description}
          </p>

          {/* Progress bar */}
          {hasProgress && !unlocked && (
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground">Progress</span>
                <span className="text-xs font-bold text-foreground">
                  {progress} / {maxProgress}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted/50">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="h-full rounded-full bg-gradient-to-r from-primary via-primary/90 to-primary/80 shadow-sm"
                />
              </div>
            </div>
          )}

          {/* Unlocked indicator */}
          {unlocked && (
            <div className="mt-3 flex items-center gap-2 text-xs text-success font-medium">
              <Check className="w-3.5 h-3.5" />
              <span>Unlocked</span>
            </div>
          )}
        </div>
      </div>

      {/* Shine effect for unlocked legendary/epic */}
      {unlocked && (rarity === 'legendary' || rarity === 'epic') && (
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full animate-shimmer" />
      )}
    </motion.div>
  )
}
