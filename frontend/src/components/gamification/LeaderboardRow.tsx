"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Trophy, Medal, Award, TrendingUp, TrendingDown, Minus } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

interface LeaderboardRowProps {
  rank: number
  previousRank?: number
  name: string
  avatar?: string
  score: number
  subtitle?: string
  isCurrentUser?: boolean
  className?: string
  userId?: string
  onClick?: () => void
}

function getRankBadge(rank: number) {
  switch (rank) {
    case 1:
      return {
        icon: Trophy,
        classes: "bg-gradient-gold text-foreground",
      }
    case 2:
      return {
        icon: Medal,
        classes: "bg-level-silver text-foreground",
      }
    case 3:
      return {
        icon: Award,
        classes: "bg-level-bronze text-white",
      }
    default:
      return null
  }
}

function getRankChange(rank: number, previousRank?: number) {
  if (previousRank === undefined) return null
  const change = previousRank - rank
  if (change > 0) return { direction: "up" as const, value: change }
  if (change < 0) return { direction: "down" as const, value: Math.abs(change) }
  return { direction: "neutral" as const, value: 0 }
}

export function LeaderboardRow({
  rank,
  previousRank,
  name,
  avatar,
  score,
  subtitle,
  isCurrentUser = false,
  className,
  userId,
  onClick,
}: LeaderboardRowProps) {
  const rankBadge = getRankBadge(rank)
  const rankChange = getRankChange(rank, previousRank)

  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)

  return (
    <div
      onClick={onClick}
      className={cn(
        "flex items-center gap-4 rounded-xl border p-4 transition-all duration-200",
        isCurrentUser
          ? "border-primary/30 bg-primary/5 shadow-glow"
          : "border-transparent bg-surface hover:bg-surface-alt hover:border-border-strong",
        onClick && "cursor-pointer",
        className
      )}
    >
      {/* Rank */}
      <div className="flex items-center gap-2 w-16">
        {rankBadge ? (
          <div
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full",
              rankBadge.classes
            )}
          >
            <rankBadge.icon className="h-4 w-4" />
          </div>
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted font-bold text-muted-foreground">
            {rank}
          </div>
        )}

        {/* Rank change indicator */}
        {rankChange && rankChange.direction !== "neutral" && (
          <div
            className={cn(
              "flex items-center text-xs font-semibold",
              rankChange.direction === "up" && "text-success",
              rankChange.direction === "down" && "text-destructive"
            )}
          >
            {rankChange.direction === "up" ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
          </div>
        )}
      </div>

      {/* Avatar & Name */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <Avatar className="h-10 w-10 border-2 border-border">
          <AvatarImage src={avatar} alt={name} />
          <AvatarFallback className="bg-gradient-primary text-white font-semibold">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className={cn("font-semibold truncate", isCurrentUser && "text-primary")}>
            {name}
            {isCurrentUser && <span className="ml-2 text-xs text-muted-foreground">(You)</span>}
          </p>
          {subtitle && (
            <p className="text-xs text-muted-foreground truncate">{subtitle}</p>
          )}
        </div>
      </div>

      {/* Score */}
      <div className="text-right">
        <p className="text-lg font-bold text-gradient-primary">{score.toLocaleString()}</p>
        <p className="text-xs text-muted-foreground">points</p>
      </div>
    </div>
  )
}
