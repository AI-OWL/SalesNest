"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XPBar } from "@/components/gamification/XPBar"
import { StreakBadge } from "@/components/gamification/StreakBadge"
import { LevelBadge } from "@/components/gamification/LevelBadge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Home,
  Trophy,
  History,
  Users,
  LogOut,
  Menu,
  X,
  Zap,
  Settings,
} from "lucide-react"
import { useAuthStore } from "@/store/authStore"

const navItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/dashboard", label: "Leaderboard", icon: Trophy },
  { href: "/history", label: "History", icon: History },
  { href: "/settings/integrations", label: "Integrations", icon: Settings },
]

interface NavbarProps {
  // Mock data - in production these would come from user state
  userXP?: number
  userMaxXP?: number
  userLevel?: number
  userStreak?: number
}

export function Navbar({
  userXP = 2450,
  userMaxXP = 3000,
  userLevel = 12,
  userStreak = 7,
}: NavbarProps) {
  const pathname = usePathname()
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)
  const { user, signOut } = useAuthStore()

  const userInitials = user?.email
    ?.split("@")[0]
    .slice(0, 2)
    .toUpperCase() || "SN"

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-primary">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold text-gradient-primary">SalesNest</span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link key={item.href} href={item.href}>
                  <Button
                    variant={isActive ? "default" : "ghost"}
                    size="sm"
                    className={cn(
                      "gap-2",
                      isActive && "bg-primary text-primary-foreground"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Button>
                </Link>
              )
            })}
          </nav>

          {/* Right side - Stats & Profile */}
          <div className="hidden md:flex items-center gap-4">
            {/* Streak */}
            <StreakBadge days={userStreak} size="sm" />

            {/* Level */}
            <LevelBadge level={userLevel} size="sm" />

            {/* XP Bar (compact) */}
            <div className="w-32">
              <XPBar
                currentXP={userXP}
                maxXP={userMaxXP}
                level={userLevel}
                showLabel={false}
                size="sm"
              />
            </div>

            {/* Profile dropdown */}
            <div className="flex items-center gap-2">
              <Link href="/profile" className="cursor-pointer">
                <Avatar className="h-8 w-8 border-2 border-primary hover:opacity-80 hover:border-primary/80 transition-all hover:scale-105">
                  <AvatarImage src="" />
                  <AvatarFallback className="bg-gradient-primary text-white text-xs font-semibold">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
              </Link>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => signOut()}
                className="text-muted-foreground hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Mobile menu button */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-border animate-slide-up">
            {/* Stats row */}
            <div className="flex items-center justify-center gap-4 pb-4 mb-4 border-b border-border">
              <StreakBadge days={userStreak} size="sm" />
              <LevelBadge level={userLevel} size="sm" />
            </div>

            {/* XP Bar */}
            <div className="px-2 pb-4 mb-4 border-b border-border">
              <XPBar
                currentXP={userXP}
                maxXP={userMaxXP}
                level={userLevel}
                size="sm"
              />
            </div>

            {/* Nav links */}
            <nav className="flex flex-col gap-1">
              {navItems.map((item) => {
                const isActive = pathname === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Button
                      variant={isActive ? "default" : "ghost"}
                      className="w-full justify-start gap-3"
                    >
                      <item.icon className="h-5 w-5" />
                      {item.label}
                    </Button>
                  </Link>
                )
              })}
              <Button
                variant="ghost"
                className="w-full justify-start gap-3 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => signOut()}
              >
                <LogOut className="h-5 w-5" />
                Sign Out
              </Button>
            </nav>
          </div>
        )}
      </div>
    </header>
  )
}
